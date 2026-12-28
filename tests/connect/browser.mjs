// Run separately with node --use-bundled-ca tests/connect/browser.mjs.
import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {mkdir} from 'node:fs/promises'
import {createInterface} from 'node:readline'
import {chromium} from 'playwright'

const output = 'tests/connect/screens'
await mkdir(output,{recursive:true})
// Isolate the real HTTP and SSE routes from the person's saved houses.
const server = spawn('python3',['-B','-c',`
import sys, tempfile, threading
import serve
from server.houses import Store
with tempfile.TemporaryDirectory() as root, serve.make_server(0) as s:
    s.houses = Store(root)
    threading.Thread(target=s.serve_forever, daemon=True).start()
    print(s.server_port,flush=True)
    sys.stdin.readline()
    s.shutdown()
`],{stdio:['pipe','pipe','inherit']})
const exited=once(server,'exit')
let browser
try {
  const lines=createInterface({input:server.stdout})
  const {value:port}=await lines[Symbol.asyncIterator]().next()
  assert.match(port,/^\d+$/)
  const base='http://127.0.0.1:'+port
  let sequence=0
  async function tool(name,args,expectError=false) {
    const response=await fetch(base+'/mcp',{method:'POST',
      headers:{'Content-Type':'application/json',Accept:'application/json, text/event-stream'},
      body:JSON.stringify({id:++sequence,jsonrpc:'2.0',method:'tools/call',params:{name,arguments:args}})})
    assert.equal(response.status,200)
    const {result}=await response.json()
    assert.equal(!!result.isError,expectError,result.content[0].text.slice(0,240))
    return expectError?JSON.parse(result.content[0].text):result.structuredContent
  }
  const plan={name:'Tea room',rooms:[{id:'den',use:'living',poly:[[0,0],[5,0],[5,4],[0,4]]}]}
  const {id,link}=await tool('start_house',{plan})
  const errors=[]
  browser=await chromium.launch({channel:'chrome',headless:true})
  const phone=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true,reducedMotion:'reduce'})
  const cdp=await phone.context().newCDPSession(phone)
  await cdp.send('Emulation.setCPUThrottlingRate',{rate:4})
  const desktop=await browser.newPage({viewport:{width:1280,height:800}})
  const pages=[phone,desktop]
  for (const page of pages) {
    page.on('pageerror',e=>errors.push(e.message))
    await page.goto(link,{waitUntil:'domcontentloaded'})
    await page.waitForFunction(()=>document.documentElement.dataset.ready==='true' && window.house?.live?.revision===1)
  }
  const seen = n=>Promise.all(pages.map(page=>page.waitForFunction(
    rev=>window.house.live?.revision===rev,n)))
  const items = page=>page.evaluate(async()=>(await window.house.get()).plan.items)
  const get = ()=>tool('check_house',{id,include_plan:true})
  const button = action=>phone.locator('#house-live [data-action="'+action+'"]')
  const ghost = page=>page.locator('#house-live canvas[data-ghost]')
  const screenshot = name=>phone.screenshot({path:output+'/'+name+'.png'})
  const pictures=await phone.evaluate(async()=>(await window.house.answer('why bake')).images.length)
  assert.ok(pictures>0)
  await tool('edit_house',{id,revision:1,commands:[{cmd:'add',id:'sofa',asset:'ph-sofa-02',room:'den',against:'north'}]})
  await seen(2)
  assert.equal((await items(phone))[0].id,'sofa')
  const move=()=>phone.evaluate(()=>window.house.move('sofa',{at:[2.6,0,1.3]}))
  assert.ok((await move()).ok)
  await seen(3)
  assert.equal((await get()).plan.items[0].by,'human')
  const commands=[{cmd:'move',id:'sofa',at:[2.1,0,2.1]}]
  assert.deepEqual((await tool('edit_house',{id,revision:3,commands},true)).ids,['sofa'])
  await tool('suggest',{id,revision:3,commands})
  await seen(4)
  for (const page of pages) {
    await ghost(page).waitFor({state:'visible'})
    assert.deepEqual((await items(page))[0].at,[2.6,0,1.3])
    const colours=await ghost(page).evaluate(canvas=>{
      const data=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data
      let green=0,red=0
      for(let i=0;i<data.length;i+=4) {
        if(data[i+1]>data[i]+45) green++
        if(data[i]>data[i+1]+45) red++
      }
      return {green,red}
    })
    assert.ok(colours.green>10 && colours.red>10)
  }
  for (const viewport of [{width:390,height:844},{width:844,height:390}]) {
    await phone.setViewportSize(viewport)
    for (const action of ['accept','discard']) {
      const box=await button(action).boundingBox()
      assert.ok(box.width>=44 && box.height>=44 && box.x>=0 && box.y>=0)
      assert.ok(box.x+box.width<=viewport.width && box.y+box.height<=viewport.height)
    }
    await screenshot('ghost-'+viewport.width)
  }
  await button('discard').tap()
  await seen(5)
  assert.deepEqual((await get()).plan.items[0].at,[2.6,0,1.3])
  assert.equal(await ghost(desktop).count(),0)
  await phone.setViewportSize({width:390,height:844})
  await tool('edit_house',{id,revision:5,commands,propose:true})
  await seen(6)
  await phone.reload({waitUntil:'domcontentloaded'})
  await ghost(phone).waitFor({state:'visible'})
  await button('accept').tap()
  await seen(7)
  assert.equal(await ghost(phone).count(),0)
  const accepted=(await get()).plan.items[0]
  assert.deepEqual(accepted.at,[2.1,0,2.1])
  assert.equal(accepted.by,'human')
  await screenshot('accepted')
  assert.ok((await phone.evaluate(()=>window.house.undo())).ok)
  await seen(8)
  assert.deepEqual((await items(desktop))[0].at,[2.6,0,1.3])
  assert.equal((await tool('edit_house',{id,revision:7,commands},true)).revision,8)
  await tool('suggest',{id,revision:8,commands})
  await seen(9)
  assert.ok((await desktop.evaluate(()=>window.house.light({hour:10}))).ok)
  await seen(10)
  assert.equal(await ghost(phone).count(),0)
  const stale=await fetch(base+'/api/houses/'+id+'/accept',{method:'POST',
    headers:{'Content-Type':'application/json'},body:JSON.stringify({revision:9})})
  assert.equal(stale.status,409)
  assert.equal((await get()).plan.light.hour,10)
  assert.deepEqual(errors,[])
  console.log('Live collaboration passed. Screenshots in '+output)
} finally {
  await browser?.close()
  server.stdin.end('\n')
  await exited
}
