import {catalogue,finishes,plan,model} from './fixture.js'
import {chromium} from 'playwright'
import {writeFile} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'

const browser=await chromium.launch({channel:'chrome',args:['--ignore-gpu-blocklist','--use-angle=metal']})
try {
  const page=await browser.newPage({viewport:{width:1280,height:800}})
  const errors=[]
  page.on('pageerror',e=>{errors.push(e);console.error(e)})
  page.on('console',m=>{if (['error','warning'].includes(m.type())) console.error(m.text().slice(0,1800));if (m.type()==='error') errors.push(m.text())})
  const root=new URL('../../web/',import.meta.url)
  const fixture=process.env.FIXTURE
  const types={js:'text/javascript',css:'text/css',html:'text/html',json:'application/json',wasm:'application/wasm',webp:'image/webp',glb:'model/gltf-binary'}
  await page.route('**/*',async route=>{
    let path=new URL(route.request().url()).pathname.slice('/house/'.length)||'index.html'
    const files={'public/catalogue.json':catalogue,'public/finishes.json':finishes,'plans/studio.json':plan,'public/test.gltf':model()}
    if (fixture && files[path]) return route.fulfill({json:files[path]})
    if (path.startsWith('api/')) return route.fulfill({json:{bakes:[]}})
    try {await route.fulfill({path:fileURLToPath(new URL(path,root)),contentType:types[path.split('.').pop()]})}
    catch {await route.fulfill({status:404})}
  })
  await page.goto('http://localhost/house/')
  await page.waitForSelector('html[data-ready=true]',{timeout:18000})
  const capture=async name=>page.screenshot({path:fileURLToPath(new URL('./'+name+'.png',import.meta.url))})
  await page.waitForTimeout(850)
  await capture('desktop')
  const data=await page.evaluate(async()=>{
    const img=await house.screenshot({width:1000,height:640})
    return typeof img==='string'?img:Object.values(img).find(v=>String(v).startsWith('data:'))
  })
  assert.ok(data?.length>4000)
  await writeFile(new URL('./shot.png',import.meta.url),Buffer.from(data.split(',')[1],'base64'))
  await page.locator('#agent-in').fill('{"cmd":"get"}\n')
  await page.waitForFunction(()=>document.querySelector('#agent-out').value.includes('"plan"'))
  await page.keyboard.press('Tab')
  await page.click('#language')
  if (fixture) {
    const initial=(await page.evaluate(async()=>(await house.get()).plan.items.length))
    await page.locator('#cards button').first().click()
    await page.locator('#view').click({position:{x:410,y:450}})
    assert.equal(await page.evaluate(async()=>(await house.get()).plan.items.length),initial+1)
    await page.click('#undo')
    assert.equal(await page.evaluate(async()=>(await house.get()).plan.items.length),initial)
  }
  await page.click('[data-view=top]')
  await page.setViewportSize({width:375,height:740})
  await page.waitForTimeout(350)
  await capture('mobile')
  assert.equal(await page.evaluate(()=>document.body.scrollWidth),375)
  assert.deepEqual(errors,[])
} finally {await browser.close()}
