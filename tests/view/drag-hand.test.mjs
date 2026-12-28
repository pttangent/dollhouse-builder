import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {start} from '../../web/agent.js'
import {check,empty} from '../../web/core/index.js'
import {editing} from '../../web/view/edit.js'
import {starters} from '../../web/view/build/start.js'

const catalogue=JSON.parse(readFileSync(new URL('../../web/public/catalogue.json',import.meta.url)))
const assets=new Map(catalogue.items.map(a=>[a.id,a]))
function el(tag,textContent=''){
  return {tag,textContent,style:{},dataset:{},classList:{add(){},remove(){},toggle(){},contains(){return false}},
    addEventListener(k,fn){this[k]=fn},setPointerCapture(){},getBoundingClientRect:()=>({left:0,top:0,width:390,height:844}),
    append(){},prepend(){},replaceChildren(){},setAttribute(){},querySelectorAll:()=>[],focus(){},showModal(){},close(){}}
}
const t=(zh,en)=>en

async function harness(){
  const nodes={},$=s=>nodes[s]??=el(s),notes=[]
  Object.assign(globalThis,{window:globalThis,document:{body:el('body'),getElementById:()=>null,querySelector:()=>null,documentElement:{dataset:{}}},
    location:new URL('http://localhost/'),addEventListener(){},matchMedia:()=>({matches:true}),cancelAnimationFrame(){},
    MutationObserver:class {observe(){}},fetch:async()=>({ok:true,json:async()=>empty()})})
  const view={shot:{view:'top',level:'g'},controls:{},walk:{},request(){},preview(){},select(){},lock(){},overlay(){},ghost(){},
    apply(plan){ui.plan=plan;editor.update()},onEdit(edit){this.edit=edit},look(shot){this.shot=shot},
    point(e,y){return y==null?e.hit:[e.clientX/40,e.clientY/40]}}
  const ui={view,$,el,t,assets,button:el,options(){},all:()=>[],pressed(){},name:a=>a?.id??'',mobile:{matches:true},
    panel(){},fit(){},recent(){},check:p=>check(p,catalogue),notice:(a,b)=>notes.push(b??a),
    async run(...args){
      const r=await view.edit(...args)
      if(r?.ok===false) notes.push(r.error)
      return r??{ok:true}
    }}
  const editor=editing(ui)
  starters(ui,editor)
  await start(view,{catalogue,finishes:[]})
  await house.set(empty())
  const canvas=$('#view')
  async function stroke(a,b=a,hit){
    const event=([x,z])=>({pointerType:'touch',pointerId:1,button:0,clientX:x*40,clientY:z*40,hit,target:canvas})
    canvas.pointerdown(event(a))
    canvas.pointermove(event(b))
    await canvas.pointerup(event(b))
  }
  return {ui,editor,$,stroke,notes}
}

test('touch from empty plot through a furnished pair of rooms, copy, demolish and loft',async()=>{
  const {ui,$,editor,stroke,notes}=await harness()
  assert.equal($('#plot').hidden,false)
  $('#start-draw').onclick()
  await stroke([0,0],[8,6])
  assert.equal(ui.plan.rooms.length,1,notes.join())
  await stroke([4,0],[4,6])
  assert.equal(ui.plan.rooms.length,2,notes.join())
  await stroke([4,1])
  assert.equal(ui.plan.rooms.length,1,notes.join())
  await stroke([4,0],[4,6])
  $('#tool-hint button').onclick()
  editor.choose(assets.get('mk-tv-unit'))
  await stroke([2,2])
  const source=ui.plan.items.find(i=>i.asset==='mk-tv-unit')
  assert.ok(source,notes.join())
  const hit=i=>({id:i.id,meta:{kind:'item',room:i.room},at:{x:i.at[0],y:.25,z:i.at[2]}})
  editor.activate('copy')
  await stroke([2,2],[2,2],hit(source))
  await stroke([6,2])
  const both=ui.plan.items.filter(i=>i.asset===source.asset)
  assert.equal(both.length,2,notes.join())
  assert.notEqual(both[0].room,both[1].room)
  editor.activate('hammer')
  await stroke([6,2],[6,2],hit(both[1]))
  assert.equal(ui.plan.items.filter(i=>i.asset===source.asset).length,1,notes.join())
  await house.undo()
  assert.equal(ui.plan.items.filter(i=>i.asset===source.asset).length,2)
  editor.cancel()
  await house.set({rooms:[{id:'room',poly:[[0,0],[8,0],[8,6],[0,6]]}]})
  $('#stair-shape').value='U'
  editor.activate('loft')
  await stroke([8,3],[4,3])
  assert.equal(ui.plan.stairs[0]?.kind,'U',notes.join())
  assert.equal(ui.plan.rooms.length,3)
  assert.deepEqual(notes,[])
})

test('the input is only a socket, preserving spaces and showing the listener reply',async()=>{
  const {$}=await harness()
  const bus=new EventTarget()
  globalThis.dispatchEvent=e=>bus.dispatchEvent(e)
  const input='  兩人，一隻狗\n午後看書  '
  $('#ask-text').value=input
  const send=()=>$('#start-ask-form').onsubmit({preventDefault(){}})
  send()
  assert.match($('#ask-reply').textContent,/No agent/)
  bus.addEventListener('house:ask',e=>{
    e.preventDefault()
    assert.equal(e.detail.text,input)
    e.detail.reply('Welcome')
  })
  send()
  assert.equal($('#ask-reply').textContent,'Welcome')
})

test('viewer guides stop requesting frames, honour reduced motion and leave no visitor in the plan',async()=>{
  const {rehearsal}=await import('../../web/view/build/round.js')
  const {floorTrace}=await import('../../web/view/build/levels.js')
  const {loft,shell}=await import('../../web/core/index.js')
  const {dailyRound}=await import('../../web/core/walk.js')
  const {Group}=await import('three')
  const {plan}=loft({rooms:[{id:'home',poly:[[0,0],[8,0],[8,8],[0,8]]}]},{room:'home',stairs:'spiral'})
  const guides=new Group(),reduced={matches:true},before=JSON.stringify(plan)
  const trace=floorTrace(guides)
  trace(plan,plan.levels[1].id,{items:[]})
  assert.equal(guides.children[0].geometry.attributes.position.count,8)
  trace(plan,plan.levels[0].id,{items:[]})
  assert.ok(!guides.children[0].visible)
  let requests=0
  const demo=rehearsal(guides,()=>requests++,reduced)
  const count=shell(plan,[]).length
  for(const who of ['dog','person']){
    const route=dailyRound(plan,[],who)
    reduced.matches=true
    demo.show(route,who)
    assert.equal(demo.step(.1),false)
    demo.jump(route.stops[0].index)
    assert.equal(guides.children[1].children[0].position.y,plan.levels[1].y)
    demo.jump(0)
    reduced.matches=false
    assert.equal(demo.step(.02),true)
    assert.equal(demo.step(200),false)
    const idle=requests
    assert.equal(demo.step(.02),false)
    assert.equal(requests,idle)
    assert.equal(shell(plan,[]).length,count)
    demo.stop()
    assert.equal(guides.children.length,1)
  }
  assert.equal(JSON.stringify(plan),before)
})
