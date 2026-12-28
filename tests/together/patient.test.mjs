import assert from 'node:assert/strict'
import {test} from 'node:test'
import {patient} from '../../web/data.js'
const quick={quiet:[30,30,30,30],pause:[1,1,1]}
test('a file that is refused or never answered is asked for again',async()=>{
  let n=0
  assert.equal(await patient(async()=>{if (n++<3) throw Error('Load failed');return 'here'},quick),'here')
  assert.equal(n,4)
  // Silence, then an answer to the second question
  assert.equal(await patient(k=>k?Promise.resolve('second'):new Promise(()=>{}),quick),'second')
  // The first answer may still come, late
  assert.equal(await patient(k=>k?new Promise(()=>{}):new Promise(r=>setTimeout(r,45,'first')),quick),'first')
})
test('it does not ask for ever, and not again for what is not there',async()=>{
  let n=0
  await assert.rejects(patient(async()=>{n++;throw Object.assign(Error('404'),{status:404})},quick),/404/)
  assert.equal(n,1)
  await assert.rejects(patient(()=>new Promise(()=>{}),quick),/no answer/)
})
