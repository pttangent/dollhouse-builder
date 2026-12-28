import {resolveObjectURL} from "node:buffer"
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {start} from '../../web/agent.js'
const catalogue=JSON.parse(readFileSync(new URL('./fixture.json',import.meta.url)))
const finishes={finishes:[{id:'oak',zh:'橡木',en:'Oak',for:['floor']}]}
const studio={id:'main',name:'起居室',poly:[[0,0],[5,0],[5,4],[0,4]]}
function stub(){
  const applied=[]
  return {applied,apply(p){applied.push(p)},onEdit(cb){this.change=cb},look(v){this.view=v},showBake(v){this.bake=v},
    exportGLB(){return new ArrayBuffer(16)},screenshot(){return 'data:image/png;base64,YQ=='}}
}
const launch=view=>start(view,{catalogue,finishes})
test('atomic edits, references by name, support follows a move, undo and redo',async()=>{
  const view=stub(),h=await launch(view)
  const result=await h.do([{cmd:'room',...studio},{cmd:'opening',kind:'window',room:'起居室',edge:'north',at:'3'},
    {cmd:'add',id:'a',asset:'橡木书桌',room:'起居室',against:'left'},{cmd:'add',asset:'book',on:'a',u:'0.75'}])
  assert.ok(result.ok,JSON.stringify(result))
  assert.deepEqual(result.problems,[])
  assert.equal(view.applied.length,2)
  const before=await h.get()
  assert.equal(before.plan.items[0].yaw,90)
  const failed=await h.do([{cmd:'remove',id:'a'},{cmd:'add',asset:'no-such-chair'}])
  assert.equal(failed.ok,false)
  assert.equal(view.applied.length,2)
  assert.deepEqual(await h.get(),before)
  assert.equal((await h.do([{cmd:'add',asset:'cab',at:[-3,0,0]}])).ok,false)
  assert.equal((await h.move('a',{against:'south'})).ok,true)
  const after=await h.get()
  assert.notDeepEqual(after.plan.items[1].at,before.plan.items[1].at)
  assert.deepEqual((await h.check()).problems,[])
  await h.undo()
  assert.deepEqual(await h.get(),before)
  await h.redo()
  assert.deepEqual(await h.get(),after)
  await view.change({cmd:'light',hour:'9.5'})
  assert.equal((await h.get()).plan.light.hour,9.5)
  await h.finish('起居室',{floor:'橡木'})
  assert.equal((await h.get()).plan.rooms[0].floor,'oak')
  await h.remove('a')
  assert.equal((await h.get()).plan.items.length,0)
})
test('read APIs, stub view, packed URL, export and zip',async()=>{
  const v=stub(),h=await launch(v)
  assert.equal((await h.catalogue({q:'餐椅',max:[.5,1,1]})).items.length,1)
  assert.equal((await h.finishes({for:'floor'})).finishes.length,1)
  await h.room(studio)
  assert.ok((await h.describe()).text.includes('起居室'))
  await h.look({view:'起居室'})
  assert.equal(v.view.view,'main')
  assert.ok((await h.screenshot({width:'800'})).url.startsWith('data:'))
  await h.show_bake('abc')
  assert.deepEqual(v.bake,{id:'abc'})
  assert.equal((await h.export('glb')).bytes,16)
  const old=globalThis.fetch
  try{
    globalThis.fetch=async()=>{throw TypeError('Offline')}
    const result=await h.bake({})
    assert.equal(result.command,'python3 dh.py bake bake.zip')
    const bytes=Buffer.from(await resolveObjectURL(result.url).arrayBuffer())
    assert.equal(bytes.readUInt32LE(0),0x04034b50)
    const data=JSON.parse(bytes.subarray(42,42+bytes.readUInt32LE(18)).toString())
    assert.ok(data.shell.length>0&&typeof data.shell[0].positions==='string')
    globalThis.fetch=async(url,options)=>({ok:true,json:async()=>({id:'job',quality:JSON.parse(options.body).quality})})
    assert.equal((await h.bake({quality:'good'})).quality,'good')
    globalThis.window={location:{href:(await h.save()).url}}
    const restored=await launch(stub())
    assert.deepEqual(await restored.get(),await h.get())
  }finally{delete globalThis.window;globalThis.fetch=old}
})
test('JSON lines run sequentially and stay usable after malformed input',async()=>{
  const handlers={},input={addEventListener:(k,f)=>handlers[k]=f},out={}
  const doc={documentElement:{dataset:{}},getElementById:k=>k==='agent-in'?input:out}
  globalThis.window={document:doc}
  try{
    await launch(stub())
    assert.equal(doc.documentElement.dataset.ready,'true')
    input.value=[JSON.stringify({cmd:'room',...studio}),'bad input','{"cmd":"check"}'].join('\n')+'\n'
    handlers.input()
    await new Promise(resolve=>setImmediate(resolve))
    assert.deepEqual(out.value.split('\n').map(s=>JSON.parse(s).ok),[true,false,true])
  }finally{delete globalThis.window}
})
