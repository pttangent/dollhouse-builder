import {test} from 'node:test'
import assert from 'node:assert/strict'
import {normalize} from '../../web/core/index.js'
import {dragging,openingAt,roomSnap} from '../../web/view/drag.js'

const plan=normalize({rooms:[
  {id:'a',level:'g',poly:[[0,0],[4,0],[4,4],[0,4]]},
  {id:'b',level:'g',poly:[[4,0],[8,0],[8,4],[4,4]]}],
  openings:[{id:'d',room:'a',edge:1,at:1,kind:'door',width:1,to:'b'}],
  items:[{id:'chair',asset:'seat',room:'a',at:[2,0,2],on:'floor',yaw:0}]})
const hit={id:'chair',meta:{kind:'item',room:'a'},at:{x:2,y:.4,z:2}}
const floor={meta:{kind:'floor',room:'a'}}
const pointer=(x,z,type='mouse')=>({clientX:x*100,clientY:z*100,pointerId:1,pointerType:type,button:0})
function setup(p=plan,assets=[{id:'seat',size:[.5,.6,.5],mount:'floor'}]){
  globalThis.matchMedia=()=>({matches:true})
  globalThis.cancelAnimationFrame=()=>{}
  const node=()=>({dataset:{},style:{},children:[],append(x){this.children.push(x)},replaceChildren(){this.children=[]},
    setPointerCapture(){},setAttribute(){},querySelectorAll:()=>[],classList:{toggle(){},remove(){},add(){}}})
  const dom={},$=key=>dom[key]??=node(),previews=[],commits=[]
  const view={shot:{view:'top'},walk:{},controls:{enabled:true},lock(v){this.locked=v},overlay(){},
    point:e=>[e.clientX/100,e.clientY/100],project:([x,y,z])=>[x*100,z*100],
    preview(next,opts){if(next) previews.push({next,opts})}}
  const ui={$,view,plan:p,t:(a,b)=>b,assets:new Map(assets.map(a=>[a.id,a])),
    el:node,notice(){},run:async(cmd,q)=>{assert.equal(cmd,'set');commits.push(q);ui.plan=q;return {ok:true}}}
  const buttons=['turn','copy','delete'].map(action=>({dataset:{action}}))
  $('#room-actions').querySelectorAll=()=>buttons
  const drag=dragging(ui,{select(){},clear(){drag.clear()}})
  return {drag,previews,commits,view,$,buttons}
}
test('the first mouse gesture moves the item, recomputes only on snap and commits once',async()=>{
  const {drag,previews,commits,view}=setup()
  drag.start(pointer(2,2),hit)
  drag.move(pointer(6,2))
  drag.move(pointer(6.001,2))
  assert.equal(previews.length,1)
  assert.equal(previews[0].next.items[0].room,'b')
  assert.equal(view.locked,true)
  assert.equal(commits.length,0)
  drag.rotate()
  drag.finish(pointer(6,2))
  await Promise.resolve()
  assert.equal(view.locked,false)
  assert.equal(commits.length,1)
  assert.equal(commits[0].items[0].yaw,90)
  assert.equal(plan.items[0].room,'a')
})
test('invalid drop and escape both leave the committed plan alone',()=>{
  const {drag,previews,commits,view}=setup()
  drag.start(pointer(2,2),hit)
  drag.move(pointer(-.2,2))
  assert.equal(previews.at(-1).opts.invalid,true)
  drag.finish(pointer(-.2,2))
  drag.start(pointer(2,2),hit)
  drag.move(pointer(2.5,2))
  drag.cancel()
  drag.finish(pointer(2.5,2))
  assert.equal(view.controls.enabled,true)
  assert.equal(commits.length,0)
})
test('dropped beside the house it stands on the ground',async()=>{
  const {drag,commits}=setup()
  drag.start(pointer(2,2),hit)
  drag.move(pointer(-1,2))
  drag.finish(pointer(-1,2))
  await Promise.resolve()
  assert.equal(commits[0].items[0].room,'outside')
  assert.ok(commits[0].items[0].at[1]<0)
})
test('touch leaves unselected objects to orbit and lifts selected ones',()=>{
  const {drag,previews}=setup()
  assert.ok(!drag.start(pointer(2,2,'touch'),hit))
  drag.start(pointer(2,2,'touch'),hit,'chair')
  drag.move(pointer(3,2.34,'touch'))
  assert.deepEqual(previews[0].next.items[0].at,[3,0,2])
})
test('floor and HTML wall handles edit the same room in place',()=>{
  const {drag,$,previews,commits}=setup()
  drag.pick(floor)
  assert.equal($('#handles').children.length,5)
  assert.match($('#drag-readout').textContent,/16 m²/)
  drag.start(pointer(1,1),floor)
  drag.move(pointer(.31,1))
  assert.equal(previews[0].next.rooms[0].poly[0][0],-.7)
  drag.cancel()
  $('#handles').children[2].onpointerdown(pointer(4,2))
  drag.move(pointer(4.5,2))
  assert.match($('#drag-readout').textContent,/4.5 m × 4 m/)
  drag.finish(pointer(4.5,2))
  assert.equal(commits[0].rooms[1].poly[0][0],4.5)
  assert.deepEqual(roomSnap(plan.rooms[0],plan.rooms,[-.29,0]),[0,0])
})
test('openings slide around a corner and one end stays fixed on resize',()=>{
  const door={meta:{kind:'door',level:'g'},at:{x:4,y:1,z:1}}
  assert.equal(openingAt(plan,door).opening,'d')
  const {drag,$,previews}=setup()
  drag.start(pointer(4,1),door)
  drag.move(pointer(2,.12))
  assert.equal(previews[0].next.openings[0].edge,0)
  assert.equal(previews[0].next.openings[0].to,undefined)
  drag.cancel()
  $('#handles').children[2].onpointerdown(pointer(4,1.5))
  drag.move(pointer(4,2))
  const o=previews.at(-1).next.openings[0]
  assert.equal(o.width,1.5)
  assert.equal(o.at-o.width/2,.5)
})
test('tabletop items transfer to a usable top in another room',()=>{
  const p=normalize({...plan,items:[
    {id:'table1',room:'a',asset:'desk',at:[2,0,2],yaw:0,on:'floor'},
    {id:'table2',room:'b',asset:'desk',at:[6,0,2],yaw:90,on:'floor'},
    {id:'cup',room:'a',asset:'cup',at:[2,.8,2],yaw:0,on:'table1'}]})
  const {drag,previews,commits}=setup(p,[
    {id:'desk',mount:'floor',size:[1,.8,.8],tops:[{x:[-.5,.5],z:[-.4,.4],y:.8}]},
    {id:'cup',mount:'surface',size:[.1,.1,.1]}])
  drag.start(pointer(2,2),{...hit,id:'cup',at:{x:2,y:.9,z:2}})
  drag.move(pointer(3,2))
  assert.equal(previews.at(-1).opts.invalid,true)
  drag.finish(pointer(6,2))
  assert.equal(commits[0].items[2].room,'b')
  assert.equal(commits[0].items[2].on,'table2')
})
test('selected room actions turn, copy the contents and delete the copy',async()=>{
  const p=normalize({...plan,rooms:[plan.rooms[0]],openings:[]})
  const {drag,buttons,commits}=setup(p)
  drag.pick(floor)
  await buttons[0].onclick()
  assert.equal(commits[0].items[0].yaw,90)
  await buttons[1].onclick()
  assert.equal(commits[1].rooms.length,2)
  assert.equal(commits[1].items[1].room,commits[1].rooms[1].id)
  await buttons[2].onclick()
  assert.deepEqual(commits[2].rooms,commits[0].rooms)
  assert.deepEqual(commits[2].items,commits[0].items)
})
