import test from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
registerHooks({resolve:(id,c,next)=>id==='three'?{url:new URL('renderer.mjs',import.meta.url).href,shortCircuit:true}:next(id,c)})
const {outermost}=await import('../../web/view/footprint.js')
const box=(x,z,w,d)=>[[x,z],[x+w,z],[x+w,z+d],[x,z+d]]
test('the last wall of a house has no room behind it, not even across a court',()=>{
  // west wing, court, east wing, and a terrace after that
  const last=outermost({levels:[{id:'g',y:0},{id:'u',y:3}],rooms:[{id:'w',level:'g',poly:box(0,0,4,5)},{id:'c',level:'g',open:true,poly:box(4,0,3,5)},{id:'e',level:'g',poly:box(7,0,4,5)},{id:'t',level:'g',open:true,poly:box(11,0,3,5)},{id:'up',level:'u',poly:box(0,-9,4,5)},{id:'over',level:'u',poly:box(0,0,4,5)}]})
  assert.equal(last('w',[1,0],[0,2]),true)       // west side, normal points into the room
  assert.equal(last('w',[-1,0],[4,2]),false)     // on the court, the east wing is beyond
  assert.equal(last('e',[1,0],[7,2]),false)
  assert.equal(last('e',[-1,0],[11,2]),true)     // only a terrace after it
  assert.equal(last('w',[0,1],[2,0]),true)       // what is upstairs does not count
  assert.equal(last('w',[0,-1],[2,5]),true)
  assert.equal(last('over',[-1,0],[4,2]),false)  // upstairs, over the court
  assert.equal(last('over',[1,0],[0,2]),true)
})
