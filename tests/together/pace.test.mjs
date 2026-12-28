import assert from 'node:assert/strict'
import {test} from 'node:test'
import {readFileSync,existsSync} from 'node:fs'
import {pace} from '../../web/view/pace.js'
const feed=(p,ms,n)=>{while (n--) p.took(ms)}
test('all triangles by default, fewer only while pictures come slowly',()=>{
  const seen=[],p=pace(l=>seen.push(l))
  feed(p,16.7,2000)
  assert.deepEqual([p.level,seen],[0,[]])
  // One hitch is nothing
  feed(p,90,4);feed(p,16.7,200)
  assert.equal(p.level,0)
  feed(p,30,40)
  assert.equal(p.level,1)
  feed(p,30,400)
  assert.deepEqual([p.level,seen],[3,[1,2,3]])
})
test('back up after a quiet stretch, and more slowly each time',()=>{
  const p=pace(()=>{})
  feed(p,40,60)
  const low=p.level
  assert.ok(low>0)
  feed(p,16.7,700)
  assert.equal(p.level,low-1)
  feed(p,16.7,700)
  assert.equal(p.level,low-1)
  // Neither fast nor slow: it stays
  feed(p,22,5000)
  assert.equal(p.level,low-1)
})
test('every animal has its four sizes',()=>{
  const at=new URL('../../web/public/people/',import.meta.url)
  for (const [name,k] of Object.entries(JSON.parse(readFileSync(new URL('kinds.json',at))))) {
    const n=k.levels.map(l=>l.triangles)
    // A small body may stand in for the sizes near it
    assert.ok(n[0]>20000 && n[1]<=15000 && n[1]>9000 && n[2]<=10000 && n[2]>9000 && n[3]<=10000 && n[3]>7000,name+' '+n)
    for (const f of [k.map,k.mask,k.irises,...k.levels.map(l=>l.file)]) assert.ok(existsSync(new URL(f,at)),f)
  }
})
