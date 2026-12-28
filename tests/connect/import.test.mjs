import test from 'node:test'
import assert from 'node:assert/strict'
import {start} from '../../web/agent.js'
import {files} from '../../web/view/files.js'

test('drop one bounded JSON file, review it, and retain undo and newer edits',async t=>{
  const room={id:'r',poly:[[0,0],[4,0],[4,3],[0,3]]}
  const h=await start({apply(){}},{catalogue:[],plan:{name:'Original',rooms:[room]}})
  const nodes={},handlers={},errors=[]
  const el=(_,textContent)=>({textContent,replaceChildren(...a){this.children=a},showModal(){this.open=true},close(){this.open=false}})
  const $=id=>nodes[id]??=el()
  globalThis.window={house:h}
  globalThis.document={addEventListener:(key,value)=>handlers[key]=value}
  t.after(()=>{delete globalThis.window;delete globalThis.document})
  files({$,el,t:(_,en)=>en,plan:(await h.get()).plan,run:(method,...args)=>h[method](...args),
    all:()=>[],button:(textContent,onclick)=>({textContent,onclick}),pressed(){},notice:(_,en)=>errors.push(en)})
  const drop=async (...files)=>{
    let stopped=false
    await handlers.drop({dataTransfer:{files,types:['Files']},preventDefault(){stopped=true}})
    assert.equal(stopped,true)
  }
  const file=new File([JSON.stringify({name:'New',rooms:[room]})],'new.json')
  const accept=()=>$('#file-menu').children.at(-1).onclick()
  await drop(file)
  assert.equal((await h.get()).plan.name,'Original')
  await accept()
  assert.equal((await h.get()).plan.name,'New')
  await h.undo()
  assert.equal((await h.get()).plan.name,'Original')
  await drop(file)
  await h.light({hour:7})
  await accept()
  assert.equal((await h.get()).plan.light.hour,7)
  const version=h.revision
  await drop(file,file)
  await drop({size:5*1024**2,name:'oversized.json'})
  await drop(new File(['{}'],'wrong.json'))
  assert.equal(errors.length,3)
  assert.equal(h.revision,version)
})
