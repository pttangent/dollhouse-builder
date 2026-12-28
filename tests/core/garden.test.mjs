import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {check,arrange} from '../../web/core/index.js'

const lib=JSON.parse(readFileSync(new URL('../../web/public/catalogue.json',import.meta.url)))
const plan=items=>({name:'Garden',levels:[{id:'g',y:0,height:2.7}],rooms:[
  {id:'home',use:'living',level:'g',poly:[[0,0],[6,0],[6,4],[0,4]]},
  {id:'yard',use:'garden',level:'g',open:true,poly:[[0,4],[12,4],[12,12],[0,12]]}],
openings:[{id:'d',room:'home',kind:'french',edge:2,at:3}],
items:items.map(([asset,x,z],i)=>({id:'i'+i,asset,room:'yard',on:'floor',at:[x,0,z],yaw:0}))})
const codes=items=>check(plan(items),lib).filter(p=>p.level==='error').map(p=>p.code??p.kind??p.message.en)

test('a bench stands in the shade, not in the trunk',()=>{
  assert.deepEqual(codes([['fs-chinaberry',8,9],['dh-garden-bench',8,7.9]]),[])
  assert.ok(codes([['fs-chinaberry',8,9],['dh-garden-bench',8,9]]).length)
})
test('a crown does not grow through the house',()=>{
  assert.ok(codes([['fs-camphor',5,5]]).length)
  assert.deepEqual(codes([['fs-camphor',8.5,8.5]]),[])
})
test('trees stand on the ground beside the house, not in it',()=>{
  const draft={levels:[{id:'g',y:0,height:2.6}],outside:{ground:'fs-lawn'},
    rooms:[{id:'a',use:'living',level:'g',box:[0,0,5,4]}],
    items:[{id:'tree',asset:'fs-longan',room:'outside',at:[-3,1]},{id:'bad',asset:'fs-longan',room:'outside',at:[2,2]},
      {id:'lamp',asset:'mk-cluster-pendant',room:'outside',at:[-3,5]}]}
  const {plan,unplaced}=arrange(draft,{catalogue:lib})
  assert.deepEqual(plan.items.map(i=>[i.id,i.room,...i.at]),[['tree','outside',-3,-.16,1]])
  assert.deepEqual(unplaced.map(u=>u.item).sort(),['bad','lamp'])
  assert.ok(!check(plan,lib).some(p=>p.level==='error'&&p.ids?.includes('tree')))
  const near={...plan,items:[{...plan.items[0],at:[-1,-.16,1]}]}
  assert.ok(check(near,lib).some(p=>p.code==='crown'))
})
