import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,existsSync} from 'node:fs'
const at=p=>new URL('../../handbook/'+p,import.meta.url)
const {answers}=JSON.parse(readFileSync(at('answers.json')))
const agent=readFileSync(new URL('../../web/agent.js',import.meta.url),'utf8')

test('every answer can be used as it is',()=>{
  assert.equal(new Set(answers.map(a=>a.id)).size,answers.length)
  for(const a of answers){
    assert.ok(a.ask.length>1 && a.say.zh && a.say.en,a.id)
    assert.ok(a.say.zh.length<=130,a.id+' is too long to say in one breath')
    if(a.picture){
      assert.ok(existsSync(at(a.picture)),a.picture)
      assert.ok(Object.keys(a.letters).length>1,a.id)
    }
    for(const d of a.do??[]) if(d.cmd) assert.ok(agent.includes(`'${d.cmd}'`),d.cmd)
  }
})

test('people hear plain words',()=>{
  // The person may say these words. We do not say them back.
  const jargon=/渲染|光照貼圖|全域光照|JSON|GLB|WebGL|動線|淨空|render|lightmap|shader|polygon/i
  for(const a of answers) for(const t of [a.say,a.more,a.next]) if(t) assert.doesNotMatch(t.zh+t.en,jargon,a.id)
})
