import test from 'node:test'
import assert from 'node:assert/strict'
import {normalize} from '../../web/core/index.js'
import {roomMove,wallMove,itemMove,openingMove,dragIssue,removeRoom} from '../../web/core/build/index.js'

const catalogue=[
  {id:'desk',mount:'floor',size:[1,.8,.6],tops:[{x:[-.5,.5],z:[-.3,.3],y:.8}]},
  {id:'cup',mount:'surface',size:[.1,.1,.1]},
  {id:'art',mount:'wall',size:[.5,.6,.05]}
]
const p=normalize({version:1,levels:[{id:'g',y:0,height:2.7},{id:'u',y:3,height:2.7}],
  rooms:[{id:'a',level:'g',poly:[[0,0],[4,0],[4,5],[0,5]]},{id:'b',level:'g',poly:[[4,0],[8,0],[8,5],[4,5]]}],
  openings:[{id:'door',kind:'door',room:'a',edge:1,at:1,width:.9,to:'b'}],
  stairs:[{id:'flight',at:[1,1],from:'g',to:'u',yaw:0,width:.9}],
  items:[{id:'table',asset:'desk',room:'b',at:[5,0,3],yaw:0,on:'floor'},
    {id:'mug',asset:'cup',room:'b',at:[5.2,.8,3],yaw:0,on:'table'},
    {id:'picture',asset:'art',room:'b',at:[4.06,1.2,3],yaw:90,on:'wall'}]})
const move=(p,room,by)=>roomMove(p,{room,by,loose:true},catalogue).plan
test('room movement carries stairs, reseats wall art and reconnects in either direction',()=>{
  const apart=move(p,'a',[-2,1])
  assert.deepEqual(apart.stairs[0].at,[-1,2])
  assert.equal(apart.openings[0].to,undefined)
  assert.equal(apart.items[2].at[0],4.1)
  assert.deepEqual(move(apart,'a',[2,-1]),p)
  const b=move(p,'b',[2,0])
  assert.deepEqual(b.items.map(i=>i.at[0]),[7,7.2,6.1])
  assert.deepEqual(move(b,'b',[-2,0]),p)
  assert.equal(dragIssue(move(p,'b',[-1,0]),catalogue,{rooms:['b']}),'rooms')
  assert.deepEqual(p.stairs[0].at,[1,1])
})
test('pushing a shared wall takes both rooms, wall art, a desk and its cup',()=>{
  const q=wallMove(p,{room:'a',edge:1,delta:.8,loose:true},catalogue).plan
  assert.equal(q.rooms[0].poly[1][0],4.8)
  assert.equal(q.rooms[1].poly[0][0],4.8)
  assert.equal(q.items[2].at[0],4.86)
  assert.ok(q.items[0].at[0]>=5.36)
  assert.ok(Math.abs(q.items[1].at[0]-q.items[0].at[0]-.2)<.001)
  assert.equal(q.openings[0].to,'b')
})
test('moving and turning a support carries its contents once',()=>{
  const {plan,moved}=itemMove(p,'table',{room:'a',at:[3,0,3],yaw:90})
  assert.deepEqual(plan.items[1].at,[3,.8,2.8])
  assert.equal(plan.items[1].room,'a')
  assert.equal(plan.items[1].yaw,90)
  assert.equal(moved.size,2)
  assert.equal(dragIssue(plan,catalogue,{moved}),undefined)
  assert.equal(dragIssue(itemMove(p,'table',{room:'a',at:[3.99,0,3],yaw:0}).plan,catalogue,{moved}),'outside')
})
test('openings change walls, reject overlapping ends, and lose deleted neighbors',()=>{
  const slide=arg=>openingMove(p,{id:'door',loose:true,...arg}).plan
  assert.equal(slide({edge:0,at:2}).openings[0].to,undefined)
  assert.equal(dragIssue(slide({width:2}),catalogue,{opening:'door'}),'opening')
  assert.equal(dragIssue(slide({width:.4}),catalogue,{opening:'door'}),'clearance')
  assert.equal(removeRoom(p,{room:'b',loose:true},catalogue).plan.openings[0].to,undefined)
})
test('a wall pushes a row only after each gap closes',()=>{
  const q=structuredClone(p)
  q.items.push({...q.items[0],id:'next',at:[6.2,0,3]})
  const pushed=wallMove(q,{room:'a',edge:1,delta:.8,loose:true},catalogue).plan
  assert.ok(Math.abs(pushed.items[3].at[0]-pushed.items[0].at[0]-1)<.001)
  const short=wallMove(q,{room:'a',edge:1,delta:.52,loose:true},catalogue).plan
  assert.equal(short.items[3].at[0],6.2)
})
