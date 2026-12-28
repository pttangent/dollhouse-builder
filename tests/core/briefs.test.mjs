import {readFileSync} from 'node:fs'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {start} from '../../web/agent.js'

// Run only the code an agent can copy from the page's linked guide.
const read=path=>readFileSync(new URL('../../web/'+path,import.meta.url),'utf8')
const blocks=[...read('llms.txt').matchAll(/```js\n([^]*?)```/g)].map(m=>m[1])
const AsyncFunction=Object.getPrototypeOf(async()=>{}).constructor
const catalogue=JSON.parse(read('public/catalogue.json')),finishes=JSON.parse(read('public/finishes.json'))
const products=new Map(catalogue.items.map(a=>[a.id,a]))
for(const [i,brief] of ['cook with an L kitchen','dinner for four','writer with eight additions'].entries()){
  test('guide brief · '+brief,async()=>{
    const photos=[],original={view:'front'}
    const view={apply(){},shot:original,look(v){this.shot=v},screenshot(size){
      photos.push({...size,...this.shot})
      return 'data:image/png;base64,YQ=='
    }}
    const h=await start(view,{catalogue,finishes})
    const source=new AsyncFunction('window',blocks[i+1]+'\nreturn result')
    const result=await source({house:h})
    assert.equal(result.ok,true,JSON.stringify(result))
    assert.deepEqual((await h.check()).problems,[])
    const {plan}=await h.get(),items=plan.items,room=plan.rooms[0]
    assert.ok(items.some(it=>products.get(it.asset).lamp))
    if(i===0){
      assert.ok(items.find(it=>it.on==='prep'))
      assert.ok(items.some(it=>it.asset==='mk-hob-60'&&it.yaw===-90))
    }else if(i===1){
      assert.equal(items.filter(it=>it.asset==='mk-shell-chair').length,4)
      assert.equal(plan.roof.kind,'gable')
    }else{
      assert.ok(items.length<=8)
      assert.equal(items.filter(it=>/laptop|all-in-one/.test(it.asset)).length,1)
      assert.ok(items.some(it=>products.get(it.asset).category==='storage'))
    }
    const shots=await h.photos({width:'960',height:'640'})
    assert.deepEqual(shots.photos.map(s=>s.name),['dollhouse','top',room.id])
    assert.ok(shots.photos.every(s=>s.url.startsWith('data:image/')))
    assert.equal(photos[2].view.eye[1],1.55)
    assert.equal(photos[2].width,960)
    assert.deepEqual(view.shot,original)
    assert.ok((await h.save()).url.includes('#p='))
    assert.ok((await h.undo()).ok)
    assert.deepEqual((await h.get()).plan.items,[])
  })
}
