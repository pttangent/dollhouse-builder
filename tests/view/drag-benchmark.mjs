// CPU time for the family plan, its shell batches and model transforms. No GPU draw.
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import * as T from 'three'
import {normalize,shell,resolve} from '../../web/core/index.js'
import {roomMove,dragIssue} from '../../web/core/build/index.js'
import {roomSnap} from '../../web/view/drag.js'

globalThis.document={baseURI:'http://localhost/'}
const {posePreview}=await import('../../web/view/scene.js')
const {batches}=await import('../../web/view/meshes.js')
const read=file=>JSON.parse(readFileSync(new URL('../../web/'+file+'.json',import.meta.url)))
const p=normalize(read('plans/family')),catalogue=read('public/catalogue')
const index=values=>new Map(values.map(v=>[v.id,v]))
const scene={items:index(p.items),rooms:index(p.rooms),fans:new Map(),house:new T.Group(),objects:new T.Group(),garden:new T.Group()}
for(const {meta,geometry} of batches(shell(p,read('public/finishes')),p)){
  const mesh=new T.Mesh(geometry)
  mesh.meta=meta
  scene.house.add(mesh)
}
for(const item of resolve(p,catalogue).items){
  const mesh=new T.Mesh()
  mesh.meta={ids:[item.id]}
  mesh.matrix.fromArray(item.matrix)
  scene.objects.add(mesh)
}
const samples=[],room='bath',before=scene.rooms.get(room)
const floor=scene.house.children.find(o=>o.meta.room===room&&o.meta.kind==='floor')
let restore=[]
for(let n=0;n<140;n++){
  const start=performance.now()
  const by=roomSnap(before,p.rooms,[.4+n*.1,.6])
  const {plan}=roomMove(p,{room,by,loose:true},catalogue)
  const invalid=dragIssue(plan,catalogue,{rooms:[room]})
  for(const undo of restore) undo()
  restore=[]
  posePreview(scene,plan,{room,invalid},restore)
  if(n>=20) samples.push(performance.now()-start)
  assert.equal(invalid,undefined)
  assert.ok(Math.abs(floor.matrix.elements[12]-by[0])<.0001)
}
for(const undo of restore) undo()
assert.equal(floor.matrix.elements[12],0)
samples.sort((a,b)=>a-b)
console.log('Family room preview CPU, ms',Object.fromEntries([.5,.95,1].map(f=>['p'+100*f,+samples[Math.ceil(samples.length*f)-1].toFixed(2)])))
