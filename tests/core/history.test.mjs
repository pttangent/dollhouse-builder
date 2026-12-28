import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {start} from '../../web/agent.js'

const catalogue=JSON.parse(readFileSync(new URL('./fixture.json',import.meta.url)))
const room={id:'a',poly:[[0,0],[9,0],[9,8],[0,8]]}
const point={id:'tap',kind:'water',at:[1,0,1],by:'human',room:'a'}
const plan={rooms:[room],points:[point]}
const launch=(initial=plan,apply=()=>{})=>start({apply},{catalogue,plan:initial})
const ok=r=>assert.ok(r.ok,r.error)

test('each command restores both sides of one undo step',async()=>{
  const h=await launch()
  const commands=[
    ['set',{...plan,levels:[{id:'g'},{id:'up'}]}],
    ['opening',{id:'door',room:'a',edge:2,at:4}],
    ['room',{...room,id:'b',level:'up',lights:false}],
    ['stairs',{at:[1,1],force:true}],
    ['remove','s1'],['remove','b'],
    ['finish','a',{floor:'oak'}],
    ['roof',{kind:'gable'}],
    ['add',{id:'d',asset:'dining-table',at:[4,0,4]}],
    ['around',{around:'d',asset:'seat',count:2,force:true}],
    ['run',{room:'a',against:'north',assets:['cab'],force:true}],
    ['add',{id:'lamp',asset:'light',at:[7,2.7,6],force:true}],
    ['light',{item:'lamp',dim:.7,warm:3600}],
    ['switch','lamp',false],
    ['render',{item:'lamp',as:'toon'}],
    ['move','lamp',{at:[7,2.7,5],force:true}],
    ['do',[{cmd:'remove',id:'lamp'},{cmd:'add',id:'l2',asset:'light',at:[6,2.7,6],force:true}]],
    ['remove','a']
  ]
  for(const [method,...args] of commands){
    const before=await h.get()
    ok(await h[method](...args))
    const after=await h.get()
    assert.notDeepEqual(after,before,method)
    ok(await h.undo())
    assert.deepEqual(await h.get(),before,method)
    ok(await h.redo())
    assert.deepEqual(await h.get(),after,method)
  }
  assert.deepEqual((await h.get()).plan.points,[])
})

test('unchanged, previewed, failed and cancelled edits leave redo intact',async()=>{
  const h=await launch(plan,p=>{if(p.name==='broken') throw Error('draw failed')})
  ok(await h.light({hour:7}))
  const after=await h.get()
  ok(await h.undo())
  const revision=h.revision
  ok(await h.preview([{cmd:'light',hour:8}]))
  assert.equal((await h.set({...plan,name:'broken'})).ok,false)
  ok(await h.do([]))
  ok(await h.set((await h.get()).plan))
  assert.equal(h.revision,revision)
  ok(await h.redo())
  assert.deepEqual(await h.get(),after)
})

test('an unrelated JSON object cannot clear a house',async()=>{
  const h=await launch()
  const before=await h.get()
  for(const input of [{},{ok:false,error:'unavailable'},{plan}, {rooms:[],points:{}}]){
    assert.equal((await h.set(input)).ok,false)
    assert.deepEqual(await h.get(),before)
  }
  ok(await h.set({rooms:[]}))
})

test('round trips keep exact room IDs, lamp overrides and human fittings',async()=>{
  const h=await launch()
  const lamp={id:'bulb',asset:'light',room:'b',by:'human',fitted:true,at:[7,2.7,6]}
  ok(await h.set({rooms:[{...room,name:'b'},{...room,id:'b',poly:[[9,0],[18,0],[18,8],[9,8]]}],
    items:[{...lamp,at:[14,2.7,6]}],openings:[{room:'b',edge:0,at:2}]}))
  const p=(await h.get()).plan
  assert.equal(p.items[0].room,'b')
  assert.equal(p.openings[0].room,'b')
  ok(await h.add({asset:'light',room:'b',at:[11,2.7,2],force:true,dim:.5,warm:3100,render:'paint'}))
  const items=(await h.get()).plan.items
  assert.equal(items[0].id,'bulb')
  assert.deepEqual([items[1].dim,items[1].warm,items[1].render],[.5,3100,'paint'])
})

test('light honours calendar and clearing overrides for all lamps',async()=>{
  const h=await launch()
  ok(await h.add({asset:'light',at:[7,2.7,6],force:true}))
  ok(await h.light({dim:.6,warm:3100,lat:-23,month:2,cycle:true}))
  ok(await h.light({dim:null,warm:null}))
  const p=(await h.get()).plan
  assert.deepEqual([p.light.lat,p.light.month,p.light.cycle],[-23,2,true])
  assert.equal(p.items[0].dim,undefined)
  assert.equal(p.items[0].warm,undefined)
})

test('a stale drawing cannot overwrite a more recent change',async()=>{
  const h=await launch()
  const guard={revision:h.revision,live:h.live}
  const pending=h.light({hour:10})
  const result=await h.set({...plan,name:'old'},guard)
  ok(await pending)
  assert.equal(result.ok,false)
  assert.equal((await h.get()).plan.light.hour,10)
})

test('split, join and loft are queued with other edits and undo as single commands',async()=>{
  const h=await launch({rooms:[{id:'home',poly:[[0,0],[8,0],[8,8],[0,8]]}]})
  const {handCommands}=await import('../../web/view/build/commands.js')
  handCommands(h,catalogue)
  const changes=await Promise.all([h.split({room:'home',axis:'x',at:4}),h.light({hour:8})])
  changes.forEach(ok)
  const divided=(await h.get()).plan
  assert.equal(divided.light.hour,8)
  ok(await h.join({room:'home',other:divided.rooms[1].id}))
  const joined=await h.get()
  ok(await h.loft({room:'home',stairs:'L'}))
  const loft=await h.get()
  ok(await h.undo())
  assert.deepEqual(await h.get(),joined)
  ok(await h.undo())
  assert.deepEqual((await h.get()).plan,divided)
  ok(await h.redo())
  ok(await h.redo())
  assert.deepEqual(await h.get(),loft)
})

test('service points stay with the room through moves, copies, partitions and deletion',async()=>{
  const {roomMove,turnRoom,takeRoom,dropRoom,removeRoom,split,join}=await import('../../web/core/build/index.js')
  const input={rooms:[room],points:[{...point,at:[6,1,0]}]}
  const moved=roomMove(input,{room:'a',by:[2,1]})
  assert.deepEqual(moved.plan.points[0].at,[8,1,1])
  const turned=turnRoom(input,{room:'a',degrees:180})
  assert.deepEqual(turned.plan.points[0].at,[3,1,8])
  const part=split(input,{room:'a',axis:'x',at:4,id:'right'})
  assert.equal(part.plan.points[0].room,'right')
  const whole=join(part.plan,{room:'a',other:'right'})
  assert.deepEqual(whole.plan.points,input.points)
  const copy=takeRoom(part.plan,{room:'right'}).plan
  assert.deepEqual(copy.points[0].at,[2,1,0])
  const both=dropRoom(input,{block:copy,at:[9,0],loose:true}).plan
  assert.equal(both.points.length,2)
  assert.equal(new Set(both.points.map(p=>p.id)).size,2)
  assert.deepEqual(both.points[1].at,[11,1,0])
  assert.deepEqual(removeRoom(both,{room:'a',loose:true}).plan.points,[both.points[1]])
})

test('room names matching mount types do not delete unrelated items',async()=>{
  const h=await launch({rooms:[room,{...room,id:'floor',poly:[[9,0],[12,0],[12,8],[9,8]]}],
    items:[{id:'chair',asset:'seat',room:'a',at:[3,0,4]}]})
  ok(await h.remove('floor'))
  assert.equal((await h.get()).plan.items.length,1)
})

test('a wall carries its service point and mixing cannot erase a human placement',async()=>{
  const {normalize,wallMove,mix}=await import('../../web/core/index.js')
  const p=normalize({...plan,points:[{...point,at:[9,1,2]}]})
  assert.deepEqual(wallMove(p,{room:'a',edge:1,delta:1}).plan.points[0].at,[10,1,2])
  delete p.points
  p.items=[{id:'s',asset:'seat',room:'a',at:[2,0,1],yaw:0,on:'floor',by:'human'}]
  const result=mix(p,{...p,items:[]},{b:'a'},{catalogue})
  assert.ok(result.reason)
  assert.equal(p.items.length,1)
})

test('a new round keeps human placements even without an explicit keep list',async()=>{
  const {options}=await import('../../web/core/design/index.js')
  const brief={needs:['A home for one']}
  const base=options(brief,{count:1})[0].plan
  const placed=base.items[0]
  placed.by='human'
  for(const choice of options(brief,{base,count:1})){
    assert.deepEqual(choice.plan.items.find(i=>i.id===placed.id),placed)
  }
})
