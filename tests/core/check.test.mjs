import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {check,place,resolve,hash,normalize} from '../../web/core/index.js'
const cat=JSON.parse(readFileSync(new URL('./fixture.json',import.meta.url)))
const room={id:'r',poly:[[0,0],[5,0],[5,5],[0,5]]}
const plan=()=>normalize({rooms:[room],openings:[{kind:'window',at:2.5},{edge:2,at:1}]})
const problems=p=>check(p,cat).filter(q=>q.level==='error')
const codes=p=>problems(p).map(q=>q.code)
function add(p,asset,params){
  const pose=place(p,cat,{asset,...params})
  assert.ok(pose.at,pose.reason)
  const item={asset,...pose,room:'r',id:asset+p.items.length}
  p.items.push(item)
  return item
}
test('normalisation, canonical SHA-256 and lamp origin',()=>{
  assert.throws(()=>normalize({rooms:[{poly:[[0,0],[1,1],[1,2],[0,2]]}]}),e=>!!e.path)
  assert.equal(hash({z:'住',a:{name:'gone',b:9.75,on_state:true}}),createHash('sha256').update('{"a":{"b":9.75},"z":"住"}').digest('hex'))
  const p=plan()
  p.items=[{id:'lamp',asset:'light',at:[2,2.7,2],yaw:90,on_state:false}]
  const {items,lamps}=resolve(p,cat)
  assert.deepEqual(lamps[0].at.map(x=>+x.toFixed(2)),[2.1,1.94,2])
  assert.equal(lamps[0].on,false)
  assert.equal(items[0].matrix.length,16)
  assert.ok(codes(p).includes('headroom'))
})
test('tucked chair, rug, rotated support, overhang, ceiling lamp and wall backing',()=>{
  const p=plan()
  const desk=add(p,'desk',{against:'west'})
  const book=add(p,'book',{on:desk.id,u:1,v:0})
  const lamp=add(p,'light',{centre:true})
  assert.ok(lamp.at[0]<1)
  const chair=add(p,'seat',{beside:desk.id,side:'front',gap:-.17,yaw:-90})
  add(p,'mat',{centre:true})
  const art=add(p,'art',{against:'north'})
  assert.deepEqual(problems(p),[])
  book.at[2]-=.2; art.at[2]+=.1; chair.at[1]+=.25
  assert.ok(codes(p).includes('support'))
  assert.ok(codes(p).includes('wall'))
  assert.ok(codes(p).includes('height'))
})
test('two-sided openings, swing, rotated collisions and bad wall',()=>{
  const p=plan()
  p.items=[{id:'a',asset:'cab',at:[2.5,0,.36]},{id:'b',asset:'cab',at:[2.2,0,.55],yaw:40},
    {id:'c',asset:'cab',at:[4,0,4.6]},{id:'d',asset:'art',at:[2.5,1,.1],on:'wall'}]
  for(const code of ['overlap','door','window','outside']) assert.ok(codes(p).includes(code))
  assert.ok(problems(p).every(q=>q.message.en&&q.message.zh&&q.ids.length))
  p.items=[{id:'swing',asset:'seat',at:[4.22,0,4.02]}]
  assert.ok(codes(p).includes('swing'))
})
test('raster finds a blocked room and a narrow passage',()=>{
  const p=plan()
  p.rooms.push({id:'b',poly:[[5,0],[8,0],[8,5],[5,5]]})
  assert.ok(codes(p).includes('unreachable'))
  p.openings.push({id:'ab',room:'r',edge:1,at:2,kind:'arch'})
  assert.deepEqual(problems(p),[])
  p.items=Array.from({length:4},(_,i)=>({id:'block'+i,asset:'cab',at:[3.1,0,.7+i*1.13],yaw:90}))
  p.openings[1].at=4
  assert.ok(codes(p).includes('unreachable'))
})
test('a low pendant over the upper treads loses headroom, an open room has no ceiling',()=>{
  const p={levels:[{id:'g'},{id:'u'}],rooms:[room,{id:'upper',level:'u',poly:room.poly}],
    stairs:[{id:'flight',at:[1,.46]}],items:[{asset:'ceiling-light',id:'lamp',at:[1,2.7,3.2],on:'ceiling'}]}
  assert.ok(problems(p).some(q=>q.code==='headroom'&&q.ids.includes('flight')))
  const q={rooms:[{...room,open:true}]}
  assert.match(place(q,cat,{asset:'ceiling-light',hang:true}).reason,/no ceiling/i)
})
test('numeric along follows a full edge across a T, names follow the observer',()=>{
  const p={rooms:[room,{id:'bay',poly:[[5,3],[7,3],[7,5],[5,5]]}]}
  const a=place(p,cat,{room:'r',asset:'art',against:'east',along:.8})
  assert.deepEqual(a.at,[4.94,1.15,4])
  const b=place(p,cat,{room:'r',asset:'art',against:'south',along:'left'})
  assert.ok(b.at[0]>4)
})
test('facing uses the target front and a turned rectangle stays clear',()=>{
  const p=plan()
  const tv=add(p,'television',{against:'west',height:1.2})
  const sofa=add(p,'sofa',{facing:tv.id,distance:2.5})
  assert.equal(sofa.yaw,-90)
  assert.ok(Math.abs(sofa.at[0]-tv.at[0]-2.535)<1e-6)
  assert.deepEqual(problems(p),[])
})
test('a wall print cannot cover a window from the opposite side',()=>{
  const p={rooms:[room,{id:'bay',poly:[[5,0],[7,0],[7,5],[5,5]]}],
    openings:[{kind:'window',room:'r',edge:1,at:2.5},{kind:'arch',room:'r',edge:1,at:4.2}],
    items:[{id:'print',asset:'art',room:'bay',at:[5.06,1,2.5],yaw:90,on:'wall'}]}
  assert.ok(codes(p).includes('window'))
  p.items[0].at[2]=1
  assert.deepEqual(problems(p),[])
})
