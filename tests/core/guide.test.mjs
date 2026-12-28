import {readFileSync,existsSync} from 'node:fs'
import test from 'node:test'
import assert from 'node:assert/strict'
import {start} from '../../web/agent.js'

const guide=readFileSync(new URL('../../web/llms.txt',import.meta.url),'utf8')
const source=guide.split('```js\n')[1].split('```')[0]
const AsyncFunction=Object.getPrototypeOf(async()=>{}).constructor
const build=new AsyncFunction('window',source+'\nreturn {review,link}')
const read=url=>JSON.parse(readFileSync(url))
const actual=new URL('../../web/public/catalogue.json',import.meta.url)
for(const file of [new URL('./fixture.json',import.meta.url),actual]){
  test('follow the worked house from the guide with '+file.pathname.split('/').at(-1),{skip:!existsSync(file)},async()=>{
    assert.ok(guide.split('\n').length<250)
    const view={apply(p){this.plan=p},look(v){this.shot=v},onEdit(){}}
    const house=await start(view,{catalogue:read(file),finishes:{finishes:[]}})
    const {review,link}=await build({house})
    assert.deepEqual(review.problems,[])
    assert.equal(view.shot.view,'dollhouse')
    assert.ok(view.plan.items.length>=1)
    assert.ok(link.url.includes('#p='))
    assert.equal((await house.undo()).ok,true)
    assert.equal(view.plan.rooms.length,0)
  })
}
