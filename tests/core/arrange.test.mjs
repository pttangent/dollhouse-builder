import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,readdirSync} from 'node:fs'
import {arrange,mend,check} from '../../web/core/index.js'

const root=new URL('../../',import.meta.url),json=p=>JSON.parse(readFileSync(new URL(p,root)))
const catalogue=json('web/public/catalogue.json'),sets=json('web/public/sets.json'),build=d=>arrange(d,{catalogue,sets})
const errors=r=>r.problems.filter(p=>p.level==='error').map(p=>p.message.en)
const room={id:'a',use:'living',box:[0,0,5,4]},door={room:'a',wall:'south',along:1,kind:'door'}

test('the draft in AGENTS.md builds without a complaint',()=>{
  const r=build(JSON.parse(readFileSync(new URL('AGENTS.md',root),'utf8').match(/```json\n(\{"name"[^]*?)```/)[1]))
  assert.deepEqual([r.error,r.unplaced,errors(r)],[undefined,[],[]])
})
for(const f of readdirSync(new URL('examples/houses/',root))) test('show house '+f+' is what its draft builds, whole and free of errors',()=>{
  const r=build(json('examples/houses/'+f))
  assert.deepEqual([r.unplaced,errors(r)],[[],[]])
  assert.deepEqual(JSON.parse(JSON.stringify(r.plan)),json('web/plans/'+f))
})
test('everything counts in one set of coordinates',()=>{
  const r=build({rooms:[room,{id:'b',use:'kitchen',box:[5,0,8,4]}],openings:[door,{between:['a','b'],kind:'arch',along:2},{room:'b',wall:'north',along:6.5,kind:'window'}],
    items:[{asset:'mk-loveseat',id:'sofa',room:'a',against:'west',along:1.5},{asset:'mk-sideboard',id:'side',room:'b',against:'north',along:6.2}]})
  const at=id=>r.plan.items.find(i=>i.id===id).at
  assert.equal(at('sofa')[2],1.5)
  assert.equal(at('side')[0],6.2)
  const o=r.plan.openings
  assert.deepEqual([o[0].edge,o[0].at],[2,4])
  assert.deepEqual([o[1].edge,o[1].at,o[1].to],[1,2,'b'])
})
test('a door past its corner slides, a wall names both sides it could mean',()=>{
  const r=build({rooms:[room],openings:[{...door,along:4.9}]})
  assert.equal(errors(r).length,0)
  assert.match(r.notes[0],/fit its wall/)
  assert.match(build({rooms:[{id:'a',box:[0,0,2,2]},{id:'b',poly:[[2,0],[5,0],[5,5],[0,5],[0,2],[2,2]]}],openings:[{between:['a','b'],kind:'door'}]}).error,/east or south|south or east/)
})
test('what finds no room is told, with the reason, and the rest is built',()=>{
  const r=build({rooms:[{id:'a',use:'hall',box:[0,0,1.6,2]}],openings:[{room:'a',wall:'south',kind:'door'}],items:[{asset:'mk-three-sofa',room:'a'},{asset:'mk-key-tray',on:'nothing'}]})
  assert.equal(r.unplaced.length,2)
  assert.ok(r.unplaced.every(u=>u.why))
})
test('mend repairs small slips, tells what moved and leaves a person’s things',()=>{
  const {plan}=build({rooms:[room],openings:[door],items:[{asset:'dh-long-desk',id:'desk',room:'a',against:'north',along:2.5},{asset:'mk-slim-laptop',id:'pc',on:'desk'},{asset:'mk-wall-mirror',id:'mirror',room:'a',against:'east',along:2}]})
  const by=(id,k,d)=>{plan.items.find(i=>i.id===id).at[k]+=d}
  by('desk',2,-.06);by('pc',1,.03);by('mirror',0,-.03);plan.openings[0].at=4.8
  assert.equal(check(plan,catalogue).filter(p=>p.level==='error').length,4)
  const r=mend(plan,{catalogue})
  assert.deepEqual(errors(r),[])
  assert.deepEqual(r.moved.map(m=>m.id).sort(),['desk','mirror','o1','pc'])
  plan.items[0].by='human'
  assert.deepEqual(mend(plan,{catalogue}).plan.items[0].at,plan.items[0].at)
})
test('snug is advice, impossible is an error, and the thing in the way is named',()=>{
  const {plan}=build({rooms:[{id:'a',use:'hall',box:[0,0,3,3]},{id:'b',use:'living',box:[0,3,3,6]}],openings:[{room:'a',wall:'north',kind:'door',along:.7},{between:['a','b'],kind:'arch',along:1.5,width:2.6}],items:[]})
  const levels=gap=>{
    const items=[{id:'chest',asset:'mk-sliding-wardrobe',room:'b',at:[1.12,0,3.6],yaw:0,on:'floor'},{id:'chair',asset:'mk-wing-chair',room:'b',at:[1,0,5.2],yaw:180,on:'floor'},
      {id:'post',asset:'mk-tall-bookcase',room:'b',at:[2.94-gap-.451,0,4.4],yaw:0,on:'floor'},{id:'post2',asset:'mk-three-sofa',room:'b',at:[2.94-gap-.95-1.122,0,4.55],yaw:0,on:'floor'}]
    return check({...plan,items},catalogue).filter(p=>['access','unreachable'].includes(p.code)&&p.ids.includes('chair'))
  }
  assert.deepEqual(levels(.52).map(p=>p.level),['warning'])
  const [no]=levels(.3)
  assert.equal(no.level,'error')
})
