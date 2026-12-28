import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {check,loft,normalize,shell,split,join} from '../../web/core/index.js'
import {context} from '../../web/core/check.js'
import {flights,stairFit,stairContact} from '../../web/core/build/stairs.js'
import {dailyRound} from '../../web/core/walk.js'
import {drawing,finishAt,platform} from '../../web/view/build/draw.js'
import {placement} from '../../web/view/drag.js'
import {readyRoom} from '../../web/view/build/start.js'
import {handCommands} from '../../web/view/build/commands.js'

const room={id:'home',poly:[[0,0],[8,0],[8,8],[0,8]]}
const start=normalize({rooms:[room]})
const catalogue=JSON.parse(readFileSync(new URL('../../web/public/catalogue.json',import.meta.url)))
const close=(a,b)=>assert.ok(Math.abs(a-b)<.0001,a+' ≠ '+b)

test('one draw tool makes a box, splits across the room, and joins on the common segment',()=>{
  const box=drawing([],room.poly[2],room.poly[0])
  assert.deepEqual(box.poly,room.poly)
  assert.equal(drawing([room],[4,1],[4,5]),undefined)
  const line=drawing([room],[4,-.2],[4.15,8])
  assert.equal(line.kind,'split')
  const {plan}=split(start,line)
  assert.equal(plan.rooms.length,2)
  assert.equal(plan.openings[0].kind,'arch')
  assert.equal(drawing(plan.rooms,[0,3],[0,3],true),undefined)
  const wall=drawing(plan.rooms,[4,2],[4.08,2],true)
  assert.equal(wall.kind,'join')
  const whole=join(plan,wall).plan
  assert.equal(whole.rooms.length,1)
  assert.equal(whole.openings.length,0)
  assert.equal(start.rooms.length,1)
  assert.deepEqual(start.rooms[0].poly,room.poly)
})

test('sample the individual wall and floor, bypass grid and wall magnets for free placement',()=>{
  const p=normalize({rooms:[{...room,walls:{1:'blue'},floor:'oak'}]})
  const hit={meta:{room:'home',kind:'wall',side:{}},at:{x:7.93,z:3}}
  assert.equal(finishAt(p,hit).finish,'blue')
  assert.equal(finishAt(p,{meta:{room:'home',kind:'floor'}}).finish,'oak')
  const a={id:'chair',size:[.5,.9,.5],mount:'floor'},q=[2.01234,.42432]
  const move=free=>placement(p,p.levels[0],a,q,0,undefined,true,free)
  assert.deepEqual(move(true).at,[q[0],0,q[1]])
  assert.notDeepEqual(move(false).at,move(true).at)
})

test('ready rooms have furniture and usable routes',()=>{
  for(const use of ['living','bedroom','study']){
    const plan=readyRoom(use,use,catalogue)
    assert.ok(plan.items.length>1)
    assert.deepEqual(check(plan,catalogue).filter(q=>q.level==='error'),[])
    assert.ok(dailyRound(plan,catalogue).points.length>1)
  }
})

test('all stair styles fit all sides, with real treads, landings, deck and void',()=>{
  const before=JSON.stringify(start)
  for(const [side,a,b] of [['east',[8,4],[4,4]],['west',[0,4],[4,4]],['north',[4,0],[4,4]],['south',[4,8],[4,4]]]){
    const args=platform(start.rooms,a,b)
    assert.equal(args.side,side)
    for(const stairs of ['straight','L','U','spiral','ladder']){
      const result=loft(start,{...args,stairs,use:'room'})
      assert.ok(result.plan,result.error)
      const {plan}=result,ctx=context(plan,[]),[t]=flights(plan,ctx.stairs)
      assert.ok(stairFit(t,ctx.walls))
      assert.ok(t.noHole)
      assert.deepEqual(t.holes,[])
      assert.ok(t.step>=.165&&t.step<=.19&&t.going>=.24&&t.going<=.29)
      assert.ok(t.from.height>=2.2&&t.from.height<=2.4&&t.to.height>=2)
      assert.ok(t.steps.length>=t.n-1)
      close(t.end[side==='east'||side==='west'?0:1],4)
      assert.ok(stairContact(t,t.from,t.steps.at(-1).poly).d>.01)
      assert.equal(stairContact(t,t.to,t.steps.at(-1).poly).d,0)
      const route=dailyRound(plan)
      assert.deepEqual(route.missed,[])
      assert.ok(route.points.some(q=>q.at[1]>0&&q.at[1]<t.to.y))
      assert.ok(route.points.some(q=>q.at[1]===t.to.y))
      assert.ok(check(plan,[]).every(q=>!['unreachable','landing','headroom'].includes(q.code)))
    }
  }
  assert.equal(JSON.stringify(start),before)
  assert.ok(loft(start,{room:'home',depth:7.5}).error)
  assert.ok(loft(start,{room:'home',depth:6,stairs:'straight'}).error)
  assert.ok(loft(start,{room:'home',stairs:'bad'}).error)
})

test('the shell leaves a full floor and a gap at the top, and frames a tall window only once',()=>{
  for(const stairs of ['straight','L','U','spiral','ladder']){
    const input={rooms:[room],openings:[{room:'home',kind:'window',edge:0,at:2,width:1.4}]}
    const {plan}=loft(input,{room:'home',stairs})
    const parts=shell(plan,[]),[t]=flights(plan)
    assert.ok(parts.every(p=>p.positions.every(Number.isFinite)))
    assert.ok(parts.some(p=>p.name.includes('tread')))
    const rail=parts.filter(p=>p.kind==='rail'&&p.level===t.to.id)
    assert.ok(rail.length)
    for(const p of rail){
      const z=Array.from(p.positions).filter((v,i)=>i%3===2)
      assert.ok(Math.max(...z)<=t.end[1]-.4||Math.min(...z)>=t.end[1]+.4)
    }
    const upper=parts.filter(p=>p.level===t.to.id&&p.kind==='floor')
    let area=0
    for(const {indices,positions:v} of upper) for(let i=0;i<indices.length;i+=3){
      const [a,b,c]=[indices[i],indices[i+1],indices[i+2]].map(k=>3*k)
      if([a,b,c].every(k=>Math.abs(v[k+1]-t.to.y)<.001))
        area+=Math.abs((v[b]-v[a])*(v[c+2]-v[a+2])-(v[b+2]-v[a+2])*(v[c]-v[a]))/2
    }
    close(area,4.1*8+2*.1*4.2)
    assert.equal(plan.openings.length,2)
    const glass=parts.filter(p=>p.kind==='glass')
    assert.ok(glass.every(p=>p.level===t.from.id))
    assert.ok(glass.some(p=>p.positions.some((v,j)=>j%3===1&&v>4)))
  }
})

test('the dog can take a narrow passage, the person must fit and tight spots are on the path',()=>{
  const route=(width,who)=>dailyRound({rooms:[
    {id:'sleep',use:'bedroom',poly:[[0,0],[4,0],[4,4],[0,4]]},
    {id:'wash',use:'bathroom',poly:[[4,0],[8,0],[8,4],[4,4]]}],
    openings:[{room:'sleep',edge:1,at:2,width,kind:'arch',to:'wash'}]},[],who)
  assert.deepEqual(route(.5,'person').missed,['wash'])
  assert.deepEqual(route(.5,'dog').missed,[])
  const person=route(.7,'person')
  assert.deepEqual(person.stops.map(s=>s.id),['sleep','wash'])
  assert.ok(person.points.some(q=>Math.abs(q.at[0]-4)<.2&&q.tight))
  assert.ok(!route(1.2,'person').points.some(q=>Math.abs(q.at[0]-4)<.2&&q.tight))
})

test('the page commands commit once through the real undo stack',async()=>{
  const {start:boot}=await import('../../web/agent.js')
  Object.assign(globalThis,{window:globalThis,location:new URL('http://localhost/'),addEventListener(){},
    document:{getElementById:()=>null,querySelector:()=>null,documentElement:{dataset:{}}},
    fetch:async()=>({ok:true,json:async()=>({rooms:[]})}),MutationObserver:class {observe(){}}})
  let p
  await boot({onEdit(){},apply(q){p=q},look(){}},{catalogue:{items:[]},finishes:[]})
  handCommands(house,[])
  await house.set(start)
  assert.ok((await house.split({room:'home',axis:'x',at:4})).ok)
  assert.ok((await house.join({room:'home',other:p.rooms.at(-1).id})).ok)
  assert.ok((await house.loft({room:'home',stairs:'L'})).ok)
  assert.equal(p.rooms.length,3)
  await house.undo()
  assert.equal(p.rooms.length,1)
  await house.undo()
  assert.equal(p.rooms.length,2)
  await house.undo()
  assert.equal(p.rooms.length,1)
})
