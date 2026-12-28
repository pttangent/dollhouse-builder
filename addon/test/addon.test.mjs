import test from 'node:test'
import assert from 'node:assert/strict'
import {Worker as Thread} from 'node:worker_threads'
import {
  BoxGeometry,Color,Group,HalfFloatType,LinearFilter,Mesh,MeshLambertMaterial,
  PlaneGeometry,PointLight,Vector3
} from 'three'
import {IrradianceGrid,RelightableLightMap} from '../RelightableLightMap.js'
import {geometry,trace} from '../geometry.js'
import {bounds,hours,resolution,study} from '../study.js'
import {readMap,error} from './compare.mjs'
import {truth} from './truth.mjs'

test('a low-angle beam intersects the translated panel from either side',()=>{
  const t=geometry({size:8,charts:[{x:0,y:0,width:8,height:8}],triangles:[{
    p:[[-2.5,0,-2],[-2.5,3,-2],[-2.5,0,2]],uv:[[2,2],[2,6],[6,2]],color:[1,1,1]
  }]})
  assert.ok(trace(t,-2,.01,-1.5,-3,2,4)>=0)
  assert.equal(trace(t,-3,.01,-1.5,3,2,4),-2)
  assert.equal(trace(t,-2,.01,-1.5,-3,2,4,.1,true),-1)
  assert.equal(trace(t,-2,2.99,-1.5,-3,2,4),-1)
})

test('filtered uv1 map agrees with independent path integration at all four hours',async()=>{
  const expected=truth()
  const {group,base,point,setHour}=study()
  const m=await new RelightableLightMap(64,{resolution}).prepare(group,[point],bounds)
  const {texture,probes,_transfer}=m
  assert.equal(texture.type,HalfFloatType)
  assert.equal(texture.channel,1)
  assert.equal(texture.minFilter,LinearFilter)
  assert.equal(texture.generateMipmaps,false)
  for(const [i,hour] of hours.entries()) {
    await m.update(setHour(hour))
    const pct=error(readMap(base,m.texture),expected[i])
    assert.ok(pct<7,hour+'h relative RGB L1 '+pct+'%')
    assert.equal(m._transfer,_transfer)
    assert.equal(m.texture,texture)
    assert.equal(m.probes,probes)
    assert.ok(probes.sh.every(Number.isFinite))
    assert.ok(probes.sh.some(v=>v>0))
  }
  point.intensity=0
  await m.update()
  assert.ok(probes.sh.every(v=>v===0))
  assert.equal(texture.version,5)
  assert.ok(readMap(base,texture).flat().every(v=>v===0))
  point.position.x+=1
  await assert.rejects(m.update(),/Moved/)
  m.dispose()
})

test('non-indexed mirrored geometry, sky units and no double-counted direct light',async()=>{
  const mesh=new Mesh(new PlaneGeometry(3,2).toNonIndexed(),new MeshLambertMaterial())
  mesh.rotation.x=-Math.PI/2
  const root=new Group()
  root.add(mesh)
  root.scale.x=-2
  root.position.set(6,2,-1)
  const before=mesh.geometry,lamp=new PointLight(0xffffff,4)
  lamp.position.set(6,4,-1)
  const m=await new RelightableLightMap(24).prepare(root,[lamp])
  assert.notEqual(mesh.geometry,before)
  assert.ok(mesh.geometry.attributes.uv1)
  await m.update()
  assert.ok(m.texture.image.data.every((v,i)=>i%4===3||!v))
  await m.update({sky:{strength:2,horizon:new Color(1,.5,.25),zenith:new Color(1,.5,.25)}})
  assert.ok(m.texture.image.data.includes(0x4000))
  assert.ok(!m.texture.image.data.includes(0x7c00))
  await assert.rejects(m.prepare(root),/new mapper/)
  m.dispose()
  assert.equal(mesh.geometry,before)
  await assert.rejects(m.update(),/prepare/)
})

test('trilinear probes use world normals and clamp at the edges',()=>{
  const probes=new IrradianceGrid(bounds,[2,1,1])
  probes.sh[0]=1
  probes.sh[12]=3
  probes.sh[15]=1
  const normal=new Vector3(1,0,0)
  assert.equal(probes.getIrradianceAt(new Vector3(),normal).r,2.5)
  assert.equal(probes.getIrradianceAt(new Vector3(20,0,0),normal).r,4)
  assert.equal(probes.getIrradianceAt(new Vector3(20,0,0),normal.negate()).r,2)
})

test('invalid inputs do not replace shared geometry',async()=>{
  const g=new BoxGeometry(),mesh=new Mesh(g,new MeshLambertMaterial())
  const m=new RelightableLightMap(32)
  await assert.rejects(m.prepare(new Group()),/visible/)
  await assert.rejects(m.prepare(mesh,[new PointLight(0xffffff,1,2)]),/inverse-square/)
  assert.equal(mesh.geometry,g)
  assert.throws(()=>new RelightableLightMap(0),RangeError)
  await m.prepare(mesh)
  await assert.rejects(m.update({sky:{strength:NaN}}),/sky strength/)
  await assert.rejects(m.update({sun:new PointLight()}),/DirectionalLight/)
  const replacement=mesh.geometry.clone()
  mesh.geometry=replacement
  m.dispose()
  assert.equal(mesh.geometry,replacement)
})

test('module worker replies in order, sleeps between changes and cancels pending work',async t=>{
  const previous=globalThis.Worker
  t.after(()=>{if(previous) globalThis.Worker=previous;else delete globalThis.Worker})
  let messages=0
  globalThis.Worker=class {
    constructor(url) {
      const code=`
        import {parentPort} from 'node:worker_threads'
        globalThis.self={postMessage:(...args)=>parentPort.postMessage(...args)}
        await import('${url.href}')
        parentPort.on('message',data=>self.onmessage({data}))
      `
      this.thread=new Thread(new URL('data:text/javascript,'+encodeURIComponent(code)))
      this.thread.on('message',data=>this.onmessage({data}))
      this.thread.on('error',error=>this.onerror(error))
    }
    postMessage(data) {messages++;this.thread.postMessage(data)}
    terminate() {this.thread.terminate()}
  }
  const {group,point,setHour,base}=study()
  const m=new RelightableLightMap(48)
  t.after(()=>m.dispose())
  await m.prepare(group,[point])
  await Promise.all([m.update(setHour(7)),m.update(setHour(22))])
  const first=readMap(base,m.texture)
  await new Promise(resolve=>setTimeout(resolve,30))
  assert.equal(messages,3)
  assert.equal(m.texture.version,2)
  await m.update(setHour(22,false))
  assert.notDeepEqual(readMap(base,m.texture),first)
  const pending=m.update(setHour(12))
  m.dispose()
  await assert.rejects(pending,/Disposed/)
})
