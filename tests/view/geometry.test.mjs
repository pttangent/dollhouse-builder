import test from 'node:test'
import assert from 'node:assert/strict'
import {normalize,check} from '../../web/core/index.js'
import {edgeAt,groupGain,locate,moveWall,onTop,rectangle,solar} from '../../web/view/geometry.js'

const plan=normalize({rooms:[{id:'a',poly:rectangle([5,4],[0,0])},{id:'b',poly:rectangle([5,0],[9,4])}],
  levels:[{id:'g',y:0,height:3},{id:'u',y:3}],
  openings:[{room:'a',edge:2,at:2,kind:'window'}]})
const art={id:'print',mount:'wall',size:[.5,.45,.02]}
test('wall snaps respect winding, shared thickness and support planes',()=>{
  const p=structuredClone(plan)
  for (let i=0;i<2;i++) {
    const wall=locate(p,p.levels[0],art,[4.88,2],0)
    assert.deepEqual(wall.at,[4.94,1.125,2])
    assert.equal(wall.yaw,-90)
    assert.equal(locate(p,p.levels[0],art,[2,.15],0).at[2],.1)
    p.rooms[0].poly.reverse()
  }
  assert.deepEqual(check({...p,items:[{...locate(p,p.levels[0],art,[4.88,2],0),id:'piece'}]},{items:[art]}).filter(i=>i.ids.includes('piece')),[])
  assert.equal(locate(p,p.levels[0],{...art,mount:'ceiling'},[2,2],0).at[1],2.84)
})
test('moving one shared wall keeps adjacent rooms connected and other openings in place',()=>{
  const moved=moveWall(plan,edgeAt(plan.rooms[0],1,[5,3]),[6,2])
  assert.equal(moved.rooms[0].poly[1][0],6)
  assert.equal(moved.rooms[1].poly[0][0],6)
  assert.equal(moved.openings[0].at,3)
  assert.equal(plan.openings[0].at,2)
})
test('rotated table limits depend on both yaws',()=>{
  const book={id:'book',size:[.2,.1,.3]}
  const desk={at:[2,1,3],yaw:90,id:'desk',room:'a'}
  const top={x:[-.6,.6],z:[-.25,.25],y:.72}
  assert.deepEqual(onTop(book,desk,top,[2.2,3.6],90).at,[2.1,1.72,3.5])
  assert.equal(onTop(book,desk,top,[1,3],90),null)
  assert.equal(onTop({...book,size:[.8,.1,.3]},desk,top,[2,3],0),null)
})
test('solar path and light group switches',()=>{
  for (let h=0;h<=24;h+=.25) {
    const {dir,day}=solar(h,70)
    assert.ok(Math.abs(Math.hypot(...dir)-1)<1e-8)
    assert.ok(day>=0 && day<=1)
  }
  assert.equal(solar(0).strength,0)
  assert.ok(solar(8).dir[0]>0 && solar(16).dir[0]<0)
  assert.equal(groupGain({items:['a','b']},new Map([['a',{on_state:true}],['b',{on_state:false}]])),.5)
})
