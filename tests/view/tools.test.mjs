import test from 'node:test'
import assert from 'node:assert/strict'
import {normalize} from '../../web/core/index.js'
import {rectangle} from '../../web/view/geometry.js'
import {clearances,credits,openingName,similar,fitLimit,roomOf} from '../../web/view/details.js'
import {floorGrid,navigation} from '../../web/view/walk.js'

const plan=normalize({wall:{outer:.2,inner:.12},rooms:[
  {id:'a',name:'客厅',poly:rectangle([0,0],[4,4])},
  {id:'b',name:'卧室',poly:rectangle([4,0],[8,4])}],
  openings:[{id:'e',room:'a',edge:1,at:2,kind:'door'}],
  items:[{id:'i',asset:'chest',at:[2,0,1],room:'a',yaw:90}]})
const chest={id:'chest',zh:'柜子',en:'Chest',category:'storage',size:[1.2,.9,.4],mount:'floor',
  tops:[{x:[-.55,.55],z:[-.18,.18],y:.9}],licence:'CC BY-NC 4.0',credit:'Artist'}
const assets=new Map([['chest',chest],['unit',{...chest,id:'unit',size:[1.3,1,.5]}],
  ['wide',{...chest,id:'wide',size:[8,1,1]}]])
const item=plan.items[0]

test('shared openings use the neighbouring room name, including when to is omitted',()=>{
  assert.equal(openingName(plan,plan.openings[0],zh=>zh),'门 1 · 客厅 → 卧室')
})
test('ruler follows the rotated footprint and shared wall thickness',()=>{
  const gaps=clearances(plan,item,chest)
  const cm=Object.fromEntries(Object.entries(gaps).map(([k,v])=>[k,Math.round(v*100)]))
  assert.deepEqual(cm,{north:30,south:230,west:170,east:174})
  assert.equal(roomOf(plan,{...item,at:[5,0,2]}).id,'b')
  assert.equal(similar(chest,assets)[0].id,'unit')
})
test('size filter checks top dimensions and vertical clearance',()=>{
  const fit=fitLimit(plan,plan.rooms[0],item,assets)
  assert.ok(fit(chest))
  assert.ok(!fit(assets.get('wide')))
  assert.ok(fit({size:[.17,.2,.75],mount:'surface'}))
  assert.ok(!fit({size:[.38,.2,.38],mount:'surface'}))
  assert.ok(!fit({...chest,size:[1,5,1]}))
})
test('text credits include the used restricted assets just once',()=>{
  const txt=credits({...plan,items:[item,item]},assets,[{...chest,id:plan.trim,licence:'CC BY 4.0',credit:'Painter'}])
  assert.equal(txt.match(/Artist/g).length,1)
  assert.ok(txt.includes('Painter'))
  assert.ok(!txt.includes('wide'))
})
test('CORE walk raster stops a fast step at a wall or item and routes through a door',()=>{
  const grid=floorGrid(plan,{items:[chest]},plan.levels[0].id)
  const nav=navigation(grid)
  assert.ok(nav.free([1,1]))
  assert.ok(!nav.free([2,1]))
  assert.ok(nav.slide([1,1],4,0)[0]<1.6)
  assert.ok(nav.slide([3,1],3,0)[0]<4)
  assert.ok(nav.slide([3,2],3,0)[0]>5.9)
  const route=nav.path([1,1],[7,1])
  assert.ok(route.length>0)
  assert.ok(route.every(p=>nav.free(p)))
  assert.ok(route.some(([x,z])=>Math.abs(x-4)<.04 && Math.abs(z-2)<.15))
  assert.ok(nav.nearest([2,1],plan.rooms[0]))
})
