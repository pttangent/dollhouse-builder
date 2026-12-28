// Run with node --use-bundled-ca tests/view/ask-browser.mjs. Add --hooks before integration.
import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {mkdtemp} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {createInterface} from 'node:readline'
import {chromium} from 'playwright'

const server=spawn('python3',['-B','tests/view/ask-server.py','--serve',...process.argv.slice(2)],{stdio:['pipe','pipe','inherit']})
const exited=once(server,'exit')
let browser
try{
  const lines=createInterface({input:server.stdout})
  const {value:port}=await lines[Symbol.asyncIterator]().next()
  assert.match(port??'',/^\d+$/)
  const base='http://127.0.0.1:'+port
  const output=await mkdtemp(join(tmpdir(),'ask-'))
  browser=await chromium.launch({channel:'chrome',headless:true})
  const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true,reducedMotion:'reduce'})
  await (await page.context().newCDPSession(page)).send('Emulation.setCPUThrottlingRate',{rate:4})
  const errors=[],logs=[],leaks=[],key='only-this-mock-has-it',address='https://chat.example.test/v1/chat/completions'
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',msg=>logs.push(msg.text()))
  let calls=0
  await page.route('**/*',async route=>{
    const r=route.request()
    if(r.url()===address){
      const headers={'Access-Control-Allow-Origin':base,'Access-Control-Allow-Headers':'authorization,content-type'}
      if(r.method()==='OPTIONS') return route.fulfill({status:204,headers})
      calls++
      assert.equal((await r.allHeaders()).authorization,'Bearer '+key)
      assert.ok(!r.postData().includes(key))
      return route.fulfill({headers,json:{choices:[{message:{content:'Morning',tool_calls:[
        {type:'function',function:{name:'light',arguments:'{"hour":8}'}}
      ]}}]}})
    }
    if(JSON.stringify([r.url(),await r.allHeaders(),r.postData()]).includes(key)) leaks.push(r.url())
    return r.url().startsWith(base+'/')?route.continue():route.abort()
  })
  const tap=s=>page.locator(s).tap()
  const send=async text=>{
    await page.locator('#ask-text').fill(text)
    await tap('#start-ask-form > .primary')
  }
  const load=async path=>{
    await page.goto(base+path,{waitUntil:'domcontentloaded'})
    await page.waitForFunction(()=>document.documentElement.dataset.ready==='true'&&!!window.house.onAsk)
  }
  const screenshot=async name=>{
    assert.ok(await page.locator('#start-dialog').evaluate(d=>d.scrollWidth<=d.clientWidth))
    assert.ok(await page.locator('#start-dialog button:visible').evaluateAll(nodes=>nodes.every(b=>b.offsetHeight>=44&&b.offsetWidth>=44)))
    await page.screenshot({path:join(output,name+'.png')})
  }
  await load('/?empty')
  await tap('#language')
  await tap('#start-ask')
  await send('A home for two')
  assert.equal(await page.locator('#ask-guide').getAttribute('open'),'')
  await screenshot('connect')
  await page.evaluate(()=>{
    window.off=house.onAsk((request,{signal})=>new Promise(resolve=>{
      window.late=()=>resolve('Too late')
      signal.onabort=()=>{window.stopped=true}
    }))
  })
  await send('Stop this')
  await tap('#ask-stop')
  assert.equal(await page.evaluate(()=>{late();off();return window.stopped}),true)
  await page.evaluate(()=>{
    house.onAsk(({text})=>({text,commands:[{cmd:'room',id:'den',poly:[[0,0],[5,0],[5,4],[0,4]]}]}))
  })
  await send('One room')
  await page.waitForSelector('#ask-preview canvas')
  assert.equal(await page.evaluate(async()=>(await house.get()).plan.rooms.length),0)
  await screenshot('preview')
  await tap('#ask-preview [data-action=discard]')
  await send('One room')
  await tap('#ask-preview [data-action=accept]')
  await page.waitForFunction(()=>!document.querySelector('#start-dialog').open)
  assert.equal(await page.evaluate(async()=>(await house.get()).plan.rooms.length),1)
  assert.ok(await page.evaluate(async()=>(await house.undo()).ok))
  const tool=async(name,args)=>{
    const result=await (await fetch(base+'/mcp',{method:'POST',headers:{'Content-Type':'application/json',
      Accept:'application/json, text/event-stream'},body:JSON.stringify({id:1,jsonrpc:'2.0',method:'tools/call',params:{name,arguments:args}})})).json()
    assert.ok(!result.result.isError)
    return result.result.structuredContent
  }
  const {id}=await tool('start_house',{plan:{rooms:[{id:'den',by:'human',poly:[[0,0],[5,0],[5,4],[0,4]]}]}})
  await load('/?house='+id)
  await tool('next_request',{id})
  await tap('[data-tab=build]')
  await tap('#ask-open')
  const text='  留下光線\n  '
  await send(text)
  let req
  for(let i=0;i<30&&!req;i++){
    req=(await tool('next_request',{id})).request
    if(!req) await page.waitForTimeout(100)
  }
  assert.equal(req.text,text)
  assert.equal(req.selected.room,'den')
  await tool('reply_request',{id,token:req.token,revision:req.revision,text:'A fresh start?',commands:[{cmd:'remove',id:'den'}]})
  await page.waitForSelector('#ask-preview canvas')
  assert.match(await page.textContent('#ask-preview strong'),/你放的|what you placed/)
  await screenshot('human')
  await tap('#ask-preview [data-action=discard]')
  await tap('#ask-guide summary')
  for(const [field,value] of Object.entries({address,model:'demo',key})) await page.locator('#ask-'+field).fill(value)
  await tap('#ask-guide button:first-child')
  await send('Morning')
  await tap('#ask-preview [data-action=accept]')
  await page.waitForFunction(()=>!document.querySelector('#start-dialog').open)
  const data=await page.evaluate(async()=>({
    house:await house.get(),link:await house.save(),export:await house.export('plan'),
    storage:[{...localStorage},{...sessionStorage}],location:location.href
  }))
  assert.equal(data.house.plan.light.hour,8)
  assert.equal(data.house.plan.rooms[0].id,'den')
  assert.equal(calls,1)
  assert.deepEqual(leaks,[])
  assert.ok(!JSON.stringify([data,logs]).includes(key))
  assert.deepEqual(errors,[])
  console.log('Ask smoke passed. Screenshots in',output)
}finally{
  await browser?.close()
  server.stdin.end()
  await exited
}
